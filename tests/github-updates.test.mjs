import test from "node:test";
import assert from "node:assert/strict";
import { securityDatabase, owner, member } from "./helpers/security-db.mjs";

test("signed push RPC scopes task completion and nightly reports to the author and project", async () => {
  const { db, load, rpc, actor, projects } = await securityDatabase();
  try {
    const repo = "team/game";
    const alpha = { ...projects[0], repo };
    const date = (await db.query("select ((now() at time zone 'Asia/Manila')::date-1)::text d"))
      .rows[0].d;
    const manual = {
      id: "existing",
      member: owner,
      date,
      project: "alpha",
      done: "Handwritten",
      doing: "Testing",
      blocked: "",
      when: "3 PM",
      day: "Yesterday",
    };
    await rpc("apply_devug_changes", [
      JSON.stringify([
        { collection: "projects", id: "alpha", before: projects[0], after: alpha },
        { collection: "checkins", id: manual.id, before: null, after: manual },
      ]),
    ]);
    const push = (...commits) => rpc("record_devug_push", ["alpha", repo, JSON.stringify(commits)]);
    const commit = (letter, message, username = "mike-rp") => ({
      id: letter.repeat(40),
      message,
      author: { username },
    });
    await assert.rejects(push(commit("a", "Fixes ALP-1")), /permission denied/);
    await db.exec(
      "reset role; set request.jwt.claim.sub=''; update auth.identities set identity_data=identity_data||'{\"user_name\":\"Mike-Rp\"}' where user_id='" +
        owner +
        "'; insert into auth.identities values('" +
        member +
        "','github','{\"user_name\":\"Tester\"}'); insert into devug_private.flow_connections(project_id,repo,webhook_secret) values('alpha','team/game',gen_random_uuid())",
    );
    await push(
      commit("a", "WIP ALP-1"),
      commit("b", "Fixes ALP-10"),
      commit("c", "Fixes ALP-1", "stranger"),
    );
    await actor(owner);
    const task = async () => (await load()).tasks.find((t) => t.project === "alpha");
    assert.equal((await task()).status, "To Do");
    assert.equal((await task()).commits.length, 1);
    await db.exec("reset role; set request.jwt.claim.sub=''");
    const fix = commit(
      "d",
      "feat: ball speed\\n\\nFixes ALP-1\\nCloses BET-1".replaceAll("\\n", "\n"),
      "Tester",
    );
    await push(fix);
    await push(fix);
    const run = () => db.exec("select devug_private.post_github_updates()");
    await run();
    await db.exec("update devug_private.github_changes set work_day=work_day-1 where not posted");
    await run();
    await run();
    await actor(owner);
    assert.equal((await task()).completedBy, member);
    assert.equal((await task()).status, "Done");
    assert.equal((await task()).activity.length, 2);
    const doc = await load();
    assert.equal(doc.tasks.find((t) => t.project === "beta").status, "To Do");
    assert.equal(doc.checkins.length, 2);
    const original = doc.checkins.find((c) => c.member === owner);
    assert.equal(original.done, "Handwritten");
    assert.equal(original.githubCommits.length, 2);
    assert.equal(doc.checkins.find((c) => c.member === member).githubCommits.length, 1);
  } finally {
    await db.close();
  }
});
