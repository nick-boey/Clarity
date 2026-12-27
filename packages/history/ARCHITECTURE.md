# The architecture of History

History reads Commits from Git, has a Translator read the files of each, and keeps the Model Changes it works out.
`read-the-history` in [the command line](../../apps/cli/ARCHITECTURE.c4) shows the order.

- **The Commits are the only source of truth.** The History Store holds nothing that cannot be rebuilt from them, so one that cannot be read, or no longer fits the branch, is rebuilt.
- **The store lies among Git's own files**, and so is never committed.
- **The store says which reading made it.** A Clarity that would read the same Commits differently raises that number, and every older store is then rebuilt. Whoever changes how a Commit is read has to raise it.
- **Git is asked as little as possible.** One Git process stays open while Commits are read, so that a long read starts Git once and not again for each Commit.
- **The Site reads the History one request at a time.** Two at once would each add the same Commits to the store.
- **Comparing two models knows nothing of Git and needs nothing of Node**, so the browser can use it too.

[History](../../docs/history.md) says what is read and when two Terms are the same one.
[The architecture of Clarity](../../ARCHITECTURE.md) has the rules for the whole.
