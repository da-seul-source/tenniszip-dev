#!/usr/bin/env bash
# 개발계 서버 올리기 (구글 Cloud Shell 에서만). 개발 사이트에 /up 으로 올라간다: curl https://dev.tenniszip.com/up -o a 그다음 bash a
main() {
  set -e
  D=$(mktemp -d)
  git clone -q --depth 1 -b dev https://github.com/da-seul-source/tenniszip "$D/t"
  bash "$D/t/functions/up-dev.sh"
}
main </dev/null
