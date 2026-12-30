/**
 * FastGPT Python native sandbox.
 *
 * This shared library exposes a tiny C ABI for python-bootstrap.py and installs
 * the Linux chroot, no_new_privs, seccomp, and uid/gid privilege drop boundary
 * for one Python worker process.
 *
 * It intentionally avoids a Go runtime: Go's cgo thread startup calls glibc
 * pthread_create(), which uses clone3() on glibc >= 2.34. Any seccomp policy
 * that denies clone3() (either the container runtime's profile or this
 * sandbox's own default-deny filter) can make pthread_create() return EPERM
 * and abort the whole Python child with "runtime/cgo: pthread_create failed".
 * A plain C library creates no background threads.
 */
#define _GNU_SOURCE

#include <errno.h>
#include <grp.h>
#include <seccomp.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <unistd.h>

#define FASTGPT_EXPORT __attribute__((visibility("default")))

#if defined(__x86_64__)
static const int allow_base_syscalls[] = {
    0,   /* read */
    1,   /* write */
    3,   /* close */
    262, /* newfstatat */
    5,   /* fstat */
    72,  /* fcntl */
    16,  /* ioctl */
    257, /* openat */
    269, /* faccessat */
    17,  /* pread64 */
    8,   /* lseek */
    217, /* getdents64 */
    /* Python tempfile/matplotlib 需要在每个 task 临时目录内建目录；路径边界由 Python guard 和 chroot 权限控制。 */
    83,  /* mkdir */
    258, /* mkdirat */
    9,   /* mmap */
    10,  /* mprotect */
    11,  /* munmap */
    12,  /* brk */
    25,  /* mremap */
    28,  /* madvise */
    13,  /* rt_sigaction */
    14,  /* rt_sigprocmask */
    131, /* sigaltstack */
    15,  /* rt_sigreturn */
    228, /* clock_gettime */
    96,  /* gettimeofday */
    35,  /* nanosleep */
    230, /* clock_nanosleep */
    39,  /* getpid */
    110, /* getppid */
    186, /* gettid */
    102, /* getuid */
    107, /* geteuid */
    104, /* getgid */
    108, /* getegid */
    115, /* getgroups */
    79,  /* getcwd */
    63,  /* uname */
    38,  /* setitimer */
    116, /* setgroups */
    106, /* setgid */
    105, /* setuid */
    202, /* futex */
    204, /* sched_getaffinity */
    24,  /* sched_yield */
    60,  /* exit */
    231, /* exit_group */
    234, /* tgkill */
    318, /* getrandom */
    290, /* eventfd2 */
    291, /* epoll_create1 */
    233, /* epoll_ctl */
    270, /* pselect6 */
    273, /* set_robust_list */
    274, /* get_robust_list */
    334, /* rseq */
};

static const int allow_network_syscalls[] = {
    41,  /* socket */
    42,  /* connect */
    49,  /* bind */
    50,  /* listen */
    43,  /* accept */
    44,  /* sendto */
    45,  /* recvfrom */
    46,  /* sendmsg */
    307, /* sendmmsg */
    47,  /* recvmsg */
    51,  /* getsockname */
    52,  /* getpeername */
    54,  /* setsockopt */
    55,  /* getsockopt */
    7,   /* poll */
    271, /* ppoll */
    281, /* epoll_pwait */
};
#elif defined(__aarch64__)
static const int allow_base_syscalls[] = {
    63,  /* read */
    64,  /* write */
    57,  /* close */
    79,  /* newfstatat */
    80,  /* fstat */
    25,  /* fcntl */
    29,  /* ioctl */
    56,  /* openat */
    48,  /* faccessat */
    78,  /* readlinkat */
    67,  /* pread64 */
    62,  /* lseek */
    61,  /* getdents64 */
    /* Python tempfile/matplotlib 需要在每个 task 临时目录内建目录；路径边界由 Python guard 和 chroot 权限控制。 */
    34,  /* mkdirat */
    222, /* mmap */
    226, /* mprotect */
    215, /* munmap */
    214, /* brk */
    216, /* mremap */
    233, /* madvise */
    134, /* rt_sigaction */
    135, /* rt_sigprocmask */
    132, /* sigaltstack */
    139, /* rt_sigreturn */
    113, /* clock_gettime */
    169, /* gettimeofday */
    101, /* nanosleep */
    115, /* clock_nanosleep */
    172, /* getpid */
    173, /* getppid */
    178, /* gettid */
    174, /* getuid */
    175, /* geteuid */
    176, /* getgid */
    177, /* getegid */
    158, /* getgroups */
    17,  /* getcwd */
    160, /* uname */
    103, /* setitimer */
    159, /* setgroups */
    144, /* setgid */
    146, /* setuid */
    98,  /* futex */
    123, /* sched_getaffinity */
    124, /* sched_yield */
    93,  /* exit */
    94,  /* exit_group */
    131, /* tgkill */
    278, /* getrandom */
    19,  /* eventfd2 */
    20,  /* epoll_create1 */
    21,  /* epoll_ctl */
    72,  /* pselect6 */
    99,  /* set_robust_list */
    100, /* get_robust_list */
    293, /* rseq */
};

static const int allow_network_syscalls[] = {
    198, /* socket */
    203, /* connect */
    200, /* bind */
    201, /* listen */
    202, /* accept */
    206, /* sendto */
    207, /* recvfrom */
    211, /* sendmsg */
    269, /* sendmmsg */
    212, /* recvmsg */
    204, /* getsockname */
    205, /* getpeername */
    208, /* setsockopt */
    209, /* getsockopt */
    73,  /* ppoll */
    22,  /* epoll_pwait */
};
#else
#error "fastgpt python sandbox native isolation only supports x86_64 and aarch64"
#endif

static char last_error[512];

static void clear_last_error(void) {
  last_error[0] = '\0';
}

static void set_last_error(const char *format, ...) {
  va_list args;
  va_start(args, format);
  vsnprintf(last_error, sizeof(last_error), format, args);
  va_end(args);
}

static int add_allow_rules(scmp_filter_ctx filter, const int *syscalls, size_t count) {
  for (size_t i = 0; i < count; i++) {
    int rc = seccomp_rule_add(filter, SCMP_ACT_ALLOW, syscalls[i], 0);
    if (rc < 0) {
      set_last_error("allow syscall %d: %s", syscalls[i], strerror(-rc));
      return -1;
    }
  }
  return 0;
}

static int load_seccomp(int enable_network) {
  scmp_filter_ctx filter = seccomp_init(SCMP_ACT_ERRNO(EPERM));
  if (filter == NULL) {
    set_last_error("create seccomp filter: %s", strerror(errno));
    return -1;
  }

  // Python warm worker is single-threaded at this point; TSYNC keeps any
  // future/native helper threads under the same filter when possible.
  int rc = seccomp_attr_set(filter, SCMP_FLTATR_CTL_TSYNC, 1);
  if (rc < 0) {
    set_last_error("configure seccomp filter: %s", strerror(-rc));
    seccomp_release(filter);
    return -1;
  }

  if (add_allow_rules(filter, allow_base_syscalls,
                      sizeof(allow_base_syscalls) / sizeof(allow_base_syscalls[0])) != 0) {
    seccomp_release(filter);
    return -1;
  }
  if (enable_network &&
      add_allow_rules(filter, allow_network_syscalls,
                      sizeof(allow_network_syscalls) / sizeof(allow_network_syscalls[0])) != 0) {
    seccomp_release(filter);
    return -1;
  }

  rc = seccomp_load(filter);
  seccomp_release(filter);
  if (rc < 0) {
    set_last_error("load seccomp filter: %s", strerror(-rc));
    return -1;
  }
  return 0;
}

/**
 * 安装当前 Python 进程的原生隔离边界。
 *
 * 调用前必须把 cwd 切到准备好的 sandbox root 并加载所有运行时文件；完成
 * chroot 和 uid/gid 降权后无法恢复原权限。seccomp 仅在显式禁用时跳过。
 */
FASTGPT_EXPORT int FastGPTInitPythonSandbox(int uid, int gid, int enable_network,
                                            int enable_seccomp) {
  clear_last_error();
  if (uid <= 0 || gid <= 0) {
    set_last_error("uid/gid must be positive");
    return 1;
  }

  if (chroot(".") != 0) {
    set_last_error("chroot: %s", strerror(errno));
    return 1;
  }
  if (chdir("/") != 0) {
    set_last_error("chdir: %s", strerror(errno));
    return 1;
  }
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0) {
    set_last_error("prctl(PR_SET_NO_NEW_PRIVS): %s", strerror(errno));
    return 1;
  }
  if (enable_seccomp && load_seccomp(enable_network) != 0) {
    return 1;
  }

  if (setgroups(0, NULL) != 0) {
    set_last_error("setgroups: %s", strerror(errno));
    return 1;
  }
  if (setgid((gid_t)gid) != 0) {
    set_last_error("setgid: %s", strerror(errno));
    return 1;
  }
  if (setuid((uid_t)uid) != 0) {
    set_last_error("setuid: %s", strerror(errno));
    return 1;
  }
  return 0;
}

FASTGPT_EXPORT char *FastGPTLastError(void) {
  const char *source = last_error;
  size_t length = strlen(source);
  char *copy = malloc(length + 1);
  if (copy == NULL) {
    return NULL;
  }
  memcpy(copy, source, length + 1);
  return copy;
}

FASTGPT_EXPORT void FastGPTFreeCString(char *value) {
  free(value);
}
