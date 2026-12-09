Option Explicit

Dim shell, fso, baseDir, pythonPath, guiPath, logPath, command, exitCode
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
baseDir = fso.GetParentFolderName(WScript.ScriptFullName)
pythonPath = fso.BuildPath(baseDir, ".venv\Scripts\python.exe")
guiPath = fso.BuildPath(baseDir, "gui.py")

If Not fso.FileExists(pythonPath) Then
    MsgBox "Python environment not found. Follow the Windows setup in README.md.", vbExclamation, "rtmlib"
    WScript.Quit 1
End If

shell.CurrentDirectory = baseDir
logPath = fso.BuildPath(shell.ExpandEnvironmentStrings("%TEMP%"), fso.GetTempName())
command = """" & pythonPath & """ -u """ & guiPath & """ > """ & logPath & """ 2>&1"
exitCode = shell.Run("""" & shell.ExpandEnvironmentStrings("%ComSpec%") & """ /d /s /c """ & command & """", 0, True)

If exitCode <> 0 Then
    MsgBox "Application failed. Check the log:" & vbCrLf & logPath, vbExclamation, "rtmlib"
Else
    On Error Resume Next
    fso.DeleteFile logPath
    On Error GoTo 0
End If
