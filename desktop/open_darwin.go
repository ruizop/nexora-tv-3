package main

import "os/exec"

func launch(url string) {
	if err := exec.Command("/usr/bin/open", url).Run(); err != nil {
		alert("Abre Safari e ingresa en " + home)
	}
}
func alert(message string) {
	exec.Command("/usr/bin/osascript", "-e", "on run argv", "-e", `display alert "Nexora TV" message (item 1 of argv)`, "-e", "end run", message).Run()
}
