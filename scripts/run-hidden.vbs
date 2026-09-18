Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = WScript.Arguments(0)
WshShell.Run "cmd /c npm run serve", 0, False
