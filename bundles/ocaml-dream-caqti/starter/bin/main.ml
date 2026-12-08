let () =
  Dream.run ~interface:"0.0.0.0" ~port:3000
  @@ Dream.logger
  @@ Dream.router
       [ Dream.get "/health" (fun _ -> Dream.json {|{"status":"ok"}|}) ]
