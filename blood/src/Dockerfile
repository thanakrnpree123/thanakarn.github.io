# The Blood 0.0.27 compiler:  docker build -t blood-0.0.27 - < Dockerfile
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates clang lld libc6-dev && rm -rf /var/lib/apt/lists/*
ADD --checksum=sha256:cf8ed8424b7a6bf28425c3464ba9f4d4c005bd0a3c424a14df612ece0e28878a https://github.com/anomalyco/blood/releases/download/v0.0.27/blood-0.0.27-linux-x86_64.tar.gz /tmp/blood.tar.gz
ENV PATH=/opt/blood:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin BLOOD_STD_STORE=/opt/blood/std-store
RUN mkdir /opt/blood && tar -xzf /tmp/blood.tar.gz -C /opt/blood && rm /tmp/blood.tar.gz && blood --version
WORKDIR /work
