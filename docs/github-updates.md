# GitHub task links and daily updates

The owner saves a repository in Project settings → General, then chooses **Authorize GitHub sync** with a GitHub account that can manage repository hooks. The existing Flow hook also works for projects without a Flow tab. Each contributor needs a linked GitHub identity, a commit email recognized by GitHub and active Devug project membership.

On default-branch pushes, Devug uses the GitHub author username on each delivered commit. It ignores unknown authors, branch deletions and other branches. Mentioning a task ID links the commit. To complete a task, start a line in the commit message with `Fixes RGM-12`, `Closes RGM-12` or `Resolves RGM-12`. Use one directive per line. For squash merges, include these lines in the final commit. A new SHA can close a reopened task, but replaying the original SHA cannot.

At 12:01 AM in Manila, the server adds the previous day's commit subjects and short hashes to Daily updates → Yesterday. It groups by project, author and day received. Manual notes stay intact. No activity means no automatic entry. The job also picks up missed days, although the UI only displays today and yesterday.

Apply migration 202612110019 before deploying project-flow-sync. Check that pg_cron is enabled, its timezone is GMT and devug-github-daily runs at 16:01 UTC. The server processes commits included in signed push deliveries after setup. There is no historical repository scan. If delivery fails, redeliver it from GitHub webhook settings. Verify with a disposable task and check the delivery response, linked commit, status and next day's update.
