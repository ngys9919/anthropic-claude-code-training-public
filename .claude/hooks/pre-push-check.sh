#!/usr/bin/env bash
#
# PreToolUse hook: before a `git push`, run the merchant console's tests and
# build. If either fails, block the push (exit 2) and say which one, and where
# the output is. Every other command passes straight through.
#
# Registered in .claude/settings.json. Reads the hook's JSON on stdin.
# The checks run on the files on disk, which includes uncommitted changes.

set -u

APP_PATH="build-battle/merchant-console"

input="$(cat)"

# Most commands are not pushes. Leave before starting Node for them.
case "$input" in
  *push*) ;;
  *) exit 0 ;;
esac

block() {
  printf '%s\n' "$@" >&2
  exit 2
}

command -v node >/dev/null 2>&1 ||
  block "Push blocked: node is not on PATH, so the tests and the build cannot run."

# Finds real `git push` calls, so that `git stash push`, or a commit message
# that mentions "git push", does not trigger the checks. Prints one line per
# push: the directory changes that lead to it, separated by \x1f.
read -r -d '' FIND_PUSHES <<'JS'
const { tool_input, cwd } = JSON.parse(require("fs").readFileSync(0, "utf8"))
const SEPARATORS = ";&|()\n"
const PREFIXES = new Set(["if", "then", "else", "elif", "do", "while", "until", "!", "{",
  "command", "exec", "env", "nohup", "sudo", "time"])
const GIT_OPTIONS_WITH_VALUE = new Set(["-c", "--git-dir", "--work-tree", "--namespace"])
const pushes = []

// Heredoc bodies are text, not commands.
const stripHeredocs = (text) =>
  text.replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n[\s\S]*?\n\s*\2(?=\s|\)|$)/g, "$3")

function substitutions(quoted) {
  const found = []
  for (let i = quoted.indexOf("$("); i !== -1; i = quoted.indexOf("$(", i + 2)) {
    let depth = 1, end = i + 2
    for (; end < quoted.length && depth; end++) {
      if (quoted[end] === "(") depth++
      if (quoted[end] === ")") depth--
    }
    found.push(quoted.slice(i + 2, depth ? end : end - 1))
  }
  return found
}

function split(text, onSubstitution) {
  const segments = [[]]
  let word = null
  const endWord = () => { if (word !== null) segments.at(-1).push(word); word = null }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === "\\") {
      if (text[i + 1] === "\n") i++
      else word = (word ?? "") + (text[++i] ?? "")
    } else if (ch === "'") {
      const end = text.indexOf("'", i + 1)
      const stop = end === -1 ? text.length : end
      word = (word ?? "") + text.slice(i + 1, stop)
      i = stop
    } else if (ch === '"') {
      let quoted = ""
      for (i++; i < text.length && text[i] !== '"'; i++) {
        if (text[i] === "\\" && '"\\$`'.includes(text[i + 1])) i++
        quoted += text[i]
      }
      substitutions(quoted).forEach(onSubstitution)
      word = (word ?? "") + quoted
    } else if (SEPARATORS.includes(ch)) {
      endWord()
      segments.push([])
    } else if (/\s/.test(ch)) endWord()
    else word = (word ?? "") + ch
  }
  endWord()
  return segments
}

function scan(text, startSteps) {
  const steps = [...startSteps]
  for (const words of split(text, (inner) => scan(inner, steps))) {
    while (words.length && (PREFIXES.has(words[0]) || /^\w+=/.test(words[0]))) words.shift()
    const name = (words[0] ?? "").replace(/^.*[\\/]/, "").replace(/\.exe$/i, "")
    if (name === "cd") steps.push(words[1] ?? "~")
    if (name === "bash" || name === "sh") {
      const c = words.findIndex((w) => /^-\w*c$/.test(w))
      if (c !== -1) scan(words[c + 1] ?? "", steps)
    }
    if (name !== "git") continue
    const target = [...steps]
    let i = 1
    for (; i < words.length && words[i].startsWith("-"); i++) {
      if (words[i] === "-C") target.push(words[++i] ?? ".")
      else if (GIT_OPTIONS_WITH_VALUE.has(words[i])) i++
    }
    if (words[i] === "push") pushes.push(target)
  }
}

scan(stripHeredocs(String(tool_input?.command ?? "")), [cwd || "."])
for (const steps of pushes) console.log(steps.join("\x1f"))
JS

# The two MSYS settings stop Git Bash rewriting the program text as if it were a path.
pushes="$(printf '%s' "$input" |
  MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' node -e "$FIND_PUSHES")" ||
  block "Push check could not read this command, so it was blocked to be safe."

[ -n "$pushes" ] || exit 0

# The repository a push runs in. Falls back to this project when the command
# changes directory in a way that cannot be followed, such as `cd "$SOMEWHERE"`.
repo_for() {
  local steps step
  IFS=$'\x1f' read -r -a steps <<<"$1"
  (
    for step in "${steps[@]}"; do
      case "$step" in "~" | "~/"*) step="$HOME${step#\~}" ;; esac
      cd "$step" 2>/dev/null || { cd "${CLAUDE_PROJECT_DIR:-.}" || exit 1; break; }
    done
    git rev-parse --show-toplevel 2>/dev/null
  )
}

check_repo() {
  local root="$1" app="$1/$APP_PATH" logs failed=() name
  # A push from some other repository is not ours to check.
  [ -f "$app/package.json" ] || return 0

  if [ ! -d "$app/node_modules" ]; then
    block "Push blocked: dependencies are not installed, so the tests and the build cannot run." \
      "Install them, then push again:" \
      "  cd \"$app\" && npm ci"
  fi

  # Inside the git directory, so the logs never show up as changes.
  logs="$(git -C "$root" rev-parse --absolute-git-dir)/pre-push-check"
  mkdir -p "$logs" || block "Push blocked: could not create the log folder $logs."

  (cd "$app" && npm test) >"$logs/tests.log" 2>&1 </dev/null || failed+=("tests")
  (cd "$app" && npm run build) >"$logs/build.log" 2>&1 </dev/null || failed+=("build")
  [ ${#failed[@]} -eq 0 ] && return 0

  {
    name="${failed[*]}"
    echo "Push blocked. Failed: ${name/ / and }."
    for name in "${failed[@]}"; do
      echo
      echo "--- $name: last lines ---"
      tail -n 15 "$logs/$name.log"
      echo "Full output:  cat \"$logs/$name.log\""
      if [ "$name" = "tests" ]; then
        echo "Run it again: cd \"$app\" && npm test"
      else
        echo "Run it again: cd \"$app\" && npm run build"
      fi
    done
  } >&2
  exit 2
}

checked=""
while IFS= read -r steps; do
  root="$(repo_for "$steps")"
  [ -n "$root" ] || continue
  case "$checked" in *"|$root|"*) continue ;; esac
  checked="$checked|$root|"
  check_repo "$root"
done <<<"$pushes"

exit 0
