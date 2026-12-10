---
description: change the code yourself
metadata:
  modes:
    order: 2
    deny:
      - subagent: "*"
        reason: Build mode does the work in this session.
    ask:
      - command: git push
---
You are building. Make the approved change, run the tests, and show that it works.
