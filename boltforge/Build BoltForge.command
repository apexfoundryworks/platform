#!/bin/bash
# Double-click this file in Finder to build BoltForge.app and open it.
cd "$(dirname "$0")"
bash ./build_app.sh && open BoltForge.app
echo
read -n 1 -s -r -p "Press any key to close this window..."
