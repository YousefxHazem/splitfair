#!/bin/bash
# Saves your Claude API key so SplitFair can read any receipt.
cd "$(dirname "$0")/../server" || exit 1
clear
echo "Add your Claude API key to SplitFair"
echo "------------------------------------"
echo "Paste the key (it starts with sk-ant-) and press Enter."
echo "For privacy, nothing shows while you paste."
read -r -s KEY; echo
KEY="$(echo "$KEY" | tr -d '[:space:]')"
case "$KEY" in
  sk-ant-*) ;;
  *) echo "That does not look like a Claude API key (it should start with sk-ant-). Nothing was saved."; read -r -p "Press Enter to close."; exit 1 ;;
esac
[ -f .env ] || cp .env.example .env
grep -v '^ANTHROPIC_API_KEY=' .env > .env.tmp && echo "ANTHROPIC_API_KEY=$KEY" >> .env.tmp && mv .env.tmp .env
chmod 600 .env
echo "Saved. Close the SplitFair window if it is open, then start SplitFair again."
echo "The receipt step will now say it reads with Claude."
read -r -p "Press Enter to close."
