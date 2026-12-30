package main

import (
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

// Only the Finder bundle needs a window. Run the same executable from
// Terminal with -console for troubleshooting, or use the normal Linux CLI.
func finderLaunch(console bool) bool {
	if console || runtime.GOOS != "darwin" {
		return false
	}
	path, err := os.Executable()
	return err == nil && filepath.Base(filepath.Dir(path)) == "MacOS" && filepath.Base(filepath.Dir(filepath.Dir(path))) == "Contents"
}

// Standard Additions displays the local stop button. No automation of
// other apps, shell commands or media access. All text is passed as data.
func receiverDialog(body, button string) *exec.Cmd {
	return exec.Command("/usr/bin/osascript",
		"-e", "on run argv",
		"-e", "display dialog (item 1 of argv) with title (item 2 of argv) buttons {(item 3 of argv)}",
		"-e", "end run", body, "180 Live Receiver "+receiverVersion, button)
}

func launchError(window bool, explanation string, err error) {
	if window {
		_ = receiverDialog(explanation, "Close").Run()
	}
	log.Fatal(explanation, " ", err)
}
