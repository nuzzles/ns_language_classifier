#!/bin/sh
# Resolve only files that ship in tarballs. Workspace symlinks can hide omissions.
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
for pkg in packages/ns-language-classifier*; do
    name=$(basename "$pkg")
    (cd "$pkg" && pnpm pack --pack-destination "$work")
    mkdir -p "$work/node_modules/$name"
    tar -xzf "$work/$name"-[0-9]*.tgz -C "$work/node_modules/$name" --strip-components=1
done
cp apps/ns-language-classifier-playground/test/wasm.test.js "$work/wasm.test.mjs"
node --test "$work/wasm.test.mjs"
