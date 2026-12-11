---
name: northwind-pr
description: Write a pull request title and description in the Northwind team's required format, from the branch diff, the git log, and the ticket. Use when the user asks to write, draft, or update a PR description for Northwind work, when /submit needs a PR body, or when the user invokes /northwind-pr.
---

# /northwind-pr

Write the pull request title and description for the work on this branch. This skill writes; it does not push or open anything.

## 1. Read before you write

Do all of this before drafting a single line.

- `git branch --show-current` for the ticket ID: `NWP-201-issue-cards` is `NWP-201`
- `git log main..HEAD` for the commits and their full messages
- `git diff main...HEAD --stat`, then `git diff main...HEAD` itself
- `git status --short` for uncommitted work. It will not be in the PR, so tell the user and do not describe it
- `docs/tickets/<TICKET-ID>.md` for the acceptance criteria and what it puts out of scope
- `docs/specs/<TICKET-ID>*.md`, if there is one, for where the build departed from the plan

Stop and ask the user if the diff is empty, or if you cannot tell which ticket this is. Never invent a ticket ID. If the user confirms there is no ticket, use a title without an ID and write "No ticket" under Acceptance criteria.

## 2. Collect the evidence

List each verification step you can prove. A step counts only if one of these is true:

- You can see the command and its output in this session
- You run it now and read the output
- The user tells you they did it. Attribute it to them

A commit message, a spec, or an earlier PR description saying "tests pass" is a claim, not evidence. Run the command again or leave it out.

Tests run before the last code change do not cover that change. Run `npm test` again in `build-battle/merchant-console`.

## 3. Check each criterion against the code

For each acceptance criterion in the ticket, find the code in the diff that meets it.

- **Met:** tick it.
- **Partial:** leave it unticked and say which part is done and which is not.
- **Not met:** leave it unticked and say so.

Intending to meet a criterion is not meeting it.

## 4. Write it in this format

Title:

```
<TICKET-ID>: <what it does>
```

Body, with these four sections in this order:

```markdown
## What changed

<One plain-language paragraph. What can someone do now that they could not do before? Not a file list.>

## How I verified it

- `<command>`: <what it printed, such as the test summary line>
- <What was clicked or requested, and what appeared>
- Not checked: <anything a reviewer would expect that was not run>

## Acceptance criteria

- [x] <criterion, word for word from the ticket>
- [ ] <criterion, word for word>. Partial: <what is done, and what is not>

## Deliberately not done

- <what was left out, why, and the follow-up ticket if there is one>
```

Keep every section. If nothing was left out, write "Nothing left out" under Deliberately not done. Drop the "Not checked" line only if there is nothing to put in it.

## 5. Hand it over

Print the title and the finished body. If `/submit` called this skill, pass both back to it. Otherwise, ask whether the user wants the PR opened, and wait for a yes.

## Rules

- **Never claim a verification step that was not actually run.** No exceptions for steps that would surely pass. If it was not run, it goes under "Not checked".
- **Quote real output.** Copy the summary line; do not retype it from memory or round the numbers.
- **Copy criteria word for word.** Do not reword one to make it easier to tick.
- **Report bad news.** A failing test or an unmet criterion goes in the description, not just in the chat.
- **Use plain language.** "Ops can now issue a card and see it in the list", not "implemented card issuance functionality".
