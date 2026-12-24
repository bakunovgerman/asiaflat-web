---
description: Review current changes via the code-reviewer subagent
agent: code-reviewer
subagent: true
---

Review the current repository changes (git diff, including new files). $ARGUMENTS

Return findings by severity with `file:line`; if there are no findings, list what you checked.
