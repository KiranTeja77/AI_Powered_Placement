# Code runner for coding practice: a pinned Piston with exactly four runtimes baked in, so nothing is
# downloaded when the container starts. Python 3.12.0, C++ (gcc 10.2.0), Node 20.11.1 and Java 21.0.5.
# Piston has no Java 21 package of its own, so that one is built here from Eclipse Temurin and
# checked against a pinned SHA-256. Trimmed of test suites, Fortran/D compilers and pip packages.
#
# Piston's isolation needs a privileged container. Use it on a developer machine or CI only.
FROM debian:bookworm-slim AS pkgs
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates tar gzip && rm -rf /var/lib/apt/lists/*
ARG REL=https://github.com/engineer-man/piston/releases/download/pkgs
RUN set -eux; mkdir -p /out; \
  for p in python:3.12.0 gcc:10.2.0 node:20.11.1; do \
    l=${p%%:*}; v=${p##*:}; d=/out/$l/$v; mkdir -p $d; \
    curl -fsSL $REL/$l-$v.pkg.tar.gz | tar xz -C $d; \
    echo "PATH=/piston/packages/$l/$v/bin:/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:." > $d/.env; \
    echo 1700000000000 > $d/.ppman-installed; \
  done
ARG JDK_URL=https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.5%2B11/OpenJDK21U-jdk_x64_linux_hotspot_21.0.5_11.tar.gz
ARG JDK_SHA=3c654d98404c073b8a7e66bffb27f4ae3e7ede47d13284c132d40a83144bfd8c
RUN set -eux; d=/out/java/21.0.5; mkdir -p $d; \
  curl -fsSL -o /tmp/jdk.tgz "$JDK_URL"; echo "$JDK_SHA  /tmp/jdk.tgz" | sha256sum -c -; \
  tar xz -C $d --strip-components=1 -f /tmp/jdk.tgz; rm /tmp/jdk.tgz; \
  rm -rf $d/jmods $d/demo $d/sample $d/src.zip; \
  printf '#!/usr/bin/env bash\nmv $1 $1.java\nfilename=$1.java\nshift\njava $filename "$@"\n' > $d/run; chmod +x $d/run; \
  printf '#!/usr/bin/env bash\nexport PATH=$PWD/bin:$PATH\n' > $d/environment; \
  printf '{\n    "language": "java",\n    "version": "21.0.5",\n    "aliases": []\n}\n' > $d/metadata.json; \
  printf '{\n  "language": "java",\n  "version": "21.0.5",\n  "aliases": [],\n  "build_platform": "docker-debian"\n}\n' > $d/pkg-info.json; \
  echo "PATH=/piston/packages/java/21.0.5/bin:/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:." > $d/.env; \
  echo 1700000000000 > $d/.ppman-installed
RUN set -eux; \
  rm -f /out/gcc/10.2.0/libexec/gcc/*/*/f951 /out/gcc/10.2.0/libexec/gcc/*/*/d21 /out/gcc/10.2.0/libexec/gcc/*/*/lto1; \
  rm -rf /out/python/3.12.0/lib/python3.12/test /out/python/3.12.0/lib/python3.12/config-3.12-x86_64-linux-gnu /out/python/3.12.0/lib/libpython3.12.a; \
  find /out/python/3.12.0/lib/python3.12/site-packages -mindepth 1 -maxdepth 1 ! -name 'pip*' ! -name 'setuptools*' ! -name '_distutils_hack' -exec rm -rf {} +; \
  find /out -name __pycache__ -type d -prune -exec rm -rf {} +
FROM ghcr.io/engineer-man/piston@sha256:2f66b7456189c4d713aa986d98eccd0b6ee16d26c7ec5f21b30e942756fd127a
COPY --from=pkgs --chown=piston:piston /out /piston/packages
