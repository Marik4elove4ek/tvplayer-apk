# Lupo Player для Windows — исходники оболочки

Оболочка (Electron) вокруг веб-версии Lupo (папка app/ — копия tvweb из tvplayer).
Сборка и выпуск — автоматически, .github/workflows/windows.yml: при изменении win/src (новый номер в package.json)
собирается установщик и выкладывается выпуск win-<версия> с файлом Lupo-Player-Setup.exe.
Файл обновлений win/version.json подписывается отдельно ключом владельца (ключа здесь нет).
