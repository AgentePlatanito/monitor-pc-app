Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = WScript.Arguments(0)
' Segundo argumento opcional: script npm a ejecutar (default: serve).
script = "serve"
If WScript.Arguments.Count > 1 Then script = WScript.Arguments(1)
WshShell.Run "cmd /c npm run " & script, 0, False
