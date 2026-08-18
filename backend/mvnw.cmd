@echo off
setlocal
set "ROOT=%~dp0"
if defined JAVA_HOME (set "JAVA=%JAVA_HOME%\bin\java.exe") else (set "JAVA=java.exe")
"%JAVA%" -version 2>&1 | findstr /r /c:"version \"21" >nul
if errorlevel 1 (
  echo Maven Wrapper: Java 21 is required. 1>&2
  exit /b 1
)
"%JAVA%" -Dmaven.multiModuleProjectDirectory="%ROOT%" -classpath "%ROOT%.mvn\wrapper\maven-wrapper.jar" org.apache.maven.wrapper.MavenWrapperMain %*
exit /b %ERRORLEVEL%
