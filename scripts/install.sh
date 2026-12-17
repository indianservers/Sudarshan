#!/bin/sh
set -eu
exec python3 "$(dirname "$0")/install5.py" --destination "${1:?Specify a new install path}" --smoke
