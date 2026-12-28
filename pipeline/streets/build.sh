#!/bin/sh
# builds the programs of this folder into $STREETS/bin
: ${STREETS:?set STREETS to the work folder}
cd "$(dirname "$0")" && mkdir -p $STREETS/bin && for p in ${*:-cut stats trial pack check countries}; do g++ -O3 -march=native -ffp-contract=off -pthread -std=c++20 -w -o $STREETS/bin/$p $p.cpp || exit 1; done
