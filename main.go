package main

import (
	"embed"
	"fmt"
	"os"

	"github.com/shio-end/KinokoServer/desktop"
)

//go:embed assets/* desktop/ui/* res/drawable-nodpi/icon.png
var ui embed.FS

func main() {
	if err := desktop.Run(ui); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
