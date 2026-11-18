-- Arranca o servidor do widget quando o OBS abre e pára-o quando o OBS fecha.
-- Instalação (uma vez): OBS > Ferramentas > Scripts > "+" > escolher este ficheiro.

obs = obslua

local function windows_path(path)
  return (path:gsub("/", "\\"))
end

-- script_path() devolve a pasta deste ficheiro (scripts/) com "/" no fim.
local scripts_dir = windows_path(script_path())

-- Cria o processo diretamente com CREATE_NO_WINDOW (via LuaJIT FFI): não aparece nenhuma janela.
local function spawn_without_window(command_line)
  local ok, created = pcall(function()
    local ffi = require("ffi")
    pcall(ffi.cdef, [[
      typedef struct _STARTUPINFOA {
        uint32_t cb; char *lpReserved; char *lpDesktop; char *lpTitle;
        uint32_t dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        uint16_t wShowWindow, cbReserved2; uint8_t *lpReserved2;
        void *hStdInput, *hStdOutput, *hStdError;
      } STARTUPINFOA;
      typedef struct _PROCESS_INFORMATION {
        void *hProcess; void *hThread; uint32_t dwProcessId; uint32_t dwThreadId;
      } PROCESS_INFORMATION;
      int CreateProcessA(const char *app, char *cmd, void *pa, void *ta, int inherit,
                         uint32_t flags, void *env, const char *cwd,
                         STARTUPINFOA *si, PROCESS_INFORMATION *pi);
      int CloseHandle(void *handle);
    ]])

    local CREATE_NO_WINDOW = 0x08000000
    local startup = ffi.new("STARTUPINFOA")
    startup.cb = ffi.sizeof(startup)
    local info = ffi.new("PROCESS_INFORMATION")
    local buffer = ffi.new("char[?]", #command_line + 1)
    ffi.copy(buffer, command_line)

    local result = ffi.C.CreateProcessA(nil, buffer, nil, nil, 0, CREATE_NO_WINDOW, nil, nil, startup, info)
    if result == 0 then return false end
    ffi.C.CloseHandle(info.hProcess)
    ffi.C.CloseHandle(info.hThread)
    return true
  end)
  return ok and created
end

local function run_hidden_script(name)
  local ps1 = scripts_dir .. name
  local powershell = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' .. ps1 .. '"'

  if spawn_without_window(powershell) then
    obs.script_log(obs.LOG_INFO, "[SpOBSfy] " .. name .. " iniciado (sem janela).")
  else
    -- Alternativa se o FFI não estiver disponível: pode piscar uma janela de consola.
    obs.script_log(obs.LOG_WARNING, "[SpOBSfy] FFI indisponível; a usar os.execute para " .. name)
    os.execute('start "" /B ' .. powershell)
  end
end

local function on_frontend_event(event)
  if event == obs.OBS_FRONTEND_EVENT_EXIT then
    run_hidden_script("stop-server.ps1")
  end
end

function script_description()
  return "Liga o servidor do widget Spotify (SpOBSfy) ao abrir o OBS e desliga-o ao fechar."
end

function script_load(settings)
  run_hidden_script("start-server.ps1")
  obs.obs_frontend_add_event_callback(on_frontend_event)
end
