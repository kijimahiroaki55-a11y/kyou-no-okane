#!/bin/zsh
# ダブルクリックで、このMacの中だけでアプリを開く。終わるときはこの画面を閉じる
cd "$(dirname "$0")" || exit 1
(sleep 1; open "http://localhost:8790/") &
exec python3 -m http.server 8790 --bind 127.0.0.1
