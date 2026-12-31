#!/bin/sh
# Rust with the target wasm32-unknown-unknown; no crates. The page needs only web/src/fast/grow.wasm. The learner: cargo build --release --bin grow
cd "$(dirname "$0")" && T=${CARGO_TARGET_DIR:-target} && RUSTFLAGS="-C target-feature=+simd128,+bulk-memory,+nontrapping-fptoint -C link-arg=-zstack-size=262144" cargo build --release --offline --target wasm32-unknown-unknown --bin engine && cp "$T/wasm32-unknown-unknown/release/engine.wasm" ../../web/src/fast/grow.wasm && ls -l ../../web/src/fast/grow.wasm
