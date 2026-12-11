``` ucm
scratch/main> load server.u

  Loading changes detected in server.u.

  + healthHandler : HttpRequest -> HttpResponse
  + serveMain     : '{IO, Exception} ()

  Run `update` to apply these changes to your codebase.

scratch/main> add

  Done.

scratch/main> compile serveMain /tmp/u/app2
```
