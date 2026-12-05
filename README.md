# Women's Health Hackathon MVP
Collaborative repository built with Claude Code.

## Working with Claude Code

### One-time setup
1. Install Claude Code and run `claude` from the **root of the repo**.
2. Run `/init` to create a `CLAUDE.md` file. This is Claude's "project briefing": what the project does, how to run it, folder structure, coding conventions, and things it should never touch.
3. **Commit `CLAUDE.md`** so everyone on the team (and every Claude session) gets the same context.
4. Make sure `.gitignore` includes:
   ```
   .env
   .env.*
   .claude/settings.local.json
   ```
   Never let secrets, API keys, or patient/user data get committed.

### ✅ Before each session
- [ ] `git checkout main && git pull`: start from the latest code.
- [ ] `git status`: working tree should be **clean** (commit or stash leftovers first).
- [ ] Create a branch for the task:
      `git checkout -b feature/short-description`
- [ ] Check that `CLAUDE.md` is still accurate (new scripts, changed folders, new rules).
- [ ] Decide on **one clear task** for the session and tell Claude:
      what to change, which files are in scope, and what "done" looks like.

### 🔄 During the session
- Ask Claude to **plan first** for anything bigger than a small fix, then approve the plan.
- Read each diff before you accept it. Don't approve changes you don't understand.
- **Commit early and often** at each working checkpoint, so it's easy to roll back.
- Claude should **never push to `main`** or force-push. Work only on your branch.
- Use `/clear` when switching to an unrelated task so old context doesn't leak in.

### ✅ After each session
- [ ] Review everything: `git diff main` (or `git log -p` for commits).
- [ ] Run the app / tests locally and confirm nothing broke.
- [ ] Check for accidental files: secrets, large data files, debug logs, `.DS_Store`.
- [ ] Commit with a clear message describing *what* and *why*:
      `git commit -m "Add scalp-change signal filter for HCP view"`
- [ ] Push the branch: `git push -u origin feature/short-description`
- [ ] Open a **Pull Request** and have a teammate review before merging.
- [ ] If you learned something Claude should know next time (a convention, a gotcha, a command), **add it to `CLAUDE.md`** and commit it.

### Team rules
- One task → one branch → one PR.
- A human reviews every PR, even if Claude wrote the code.
- Mention in the PR description if the code was AI-assisted.
- Pull `main` into your branch regularly to avoid big merge conflicts.
