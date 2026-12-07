// Package migrations embeds the SQL migrations applied at startup (and read by sqlc as the schema).
package migrations

import "embed"

//go:embed *.sql
var FS embed.FS
