# Local test

You need Docker, curl, openssl and python3. The test makes its own throwaway passwords and removes everything it created.

```bash
deploy/test/test.sh                                # all checks, with a sample of two controls
npm run build
deploy/test/test.sh "$PWD/dist/export/probo-zks-bg.json"   # the same checks with the real Bulgarian file
KEEP=1 deploy/test/test.sh                         # leaves Probo running and prints its address
```

To try the import by hand, use `KEEP=1`, sign in with the printed details and open Governance, Frameworks, Import. A framework that is already there is refused, so delete it first.
