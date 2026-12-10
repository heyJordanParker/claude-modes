---
description: commit the work, then return
metadata:
  modes:
    order: 4
    lasts: turn
    after:
      - command: git commit
        enter: propose
---
Commit the work with a message that says what changed and why. Then stop.
