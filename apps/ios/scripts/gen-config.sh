#!/bin/sh
# Writes Config.xcconfig from the Expo app's .env so both apps talk to the same server and Privy app.
set -e
cd "$(dirname "$0")/.."
ENV=../mobile/.env
get() { grep "^$1=" "$ENV" | head -1 | cut -d= -f2- | tr -d '"'; }
# xcconfig treats // as a comment, so split it.
API=$(get EXPO_PUBLIC_API_URL | sed 's#//#/$()/#')
{
  echo "TABLINE_API_URL = $API"
  echo "TABLINE_PRIVY_APP_ID = $(get EXPO_PUBLIC_PRIVY_APP_ID)"
  echo "TABLINE_PRIVY_CLIENT_ID = $(get EXPO_PUBLIC_PRIVY_CLIENT_ID)"
  echo "TABLINE_CHAIN = $(get EXPO_PUBLIC_CHAIN)"
} > Config.xcconfig
echo "Wrote Config.xcconfig"
