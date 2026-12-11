``` ucm
scratch/main> lib.install @unison/http/releases/15.1.0

  I installed @unison/http/releases/15.1.0 into
  lib.unison_http_15_1_0

scratch/main> lib.install @unison/cloud

  I installed @unison/cloud/releases/27.3.1 into
  lib.unison_cloud_27_3_1

scratch/main> load server.u

  Loading changes detected in server.u.

  + healthHandler : HttpRequest -> HttpResponse
  + serveMain     : '{IO, Exception} ()

  Run `update` to apply these changes to your codebase.

scratch/main> add

  Done.

scratch/main> compile serveMain /tmp/u/app
```
