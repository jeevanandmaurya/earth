#!/bin/sh
# clang 18 with lld (Ubuntu: apt-get install clang lld). No libraries are used. The page needs only web/src/fast/kernels.wasm.
# -ffp-contract=off and no fast-math: every sum is made as it is written, as JavaScript does.
cd "$(dirname "$0")" && clang++ --target=wasm32 -std=c++20 -O3 -msimd128 -mbulk-memory -mnontrapping-fptoint -ffp-contract=off -fno-exceptions -fno-rtti -ffreestanding -nostdlib -Wall -Wno-unused-function \
  -Wl,--no-entry -Wl,--strip-all -Wl,--import-memory -Wl,-z,stack-size=65536 -o ../../web/src/fast/kernels.wasm land.cpp && chmod 644 ../../web/src/fast/kernels.wasm && ls -l ../../web/src/fast/kernels.wasm
