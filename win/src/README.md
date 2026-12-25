Исходники Windows-оболочки Lupo (восстановлены 15.12.2026 из установленной программы).
Папка `app` (веб-часть) — копия `tvweb` соответствующей версии, в репозитории не дублируется.
Сборка: скопировать `tvweb` в `app`, `npm i -D electron-builder`, `electron-builder --win dir --x64 -c.electronVersion=45.8.2`,
затем `makensis setup.nsi` (нужен пакет nsis) → `dist/Lupo-Player-Setup.exe`. Подробности и порядок выкладки — в конце NEXT.md (запись от 15.12.2026).
