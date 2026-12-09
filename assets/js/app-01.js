
    (() => {
      // Aplicar el tema guardado antes de que el CSS pinte la pantalla de carga.
      try {
        const theme = localStorage.getItem('serviportones_visual_theme');
        if (['classic', 'christmas', 'easter', 'holy-week', 'halloween'].includes(theme)) {
          document.documentElement.dataset.seasonalTheme = theme;
        }
      } catch (error) {}
      const root = document.documentElement;
      // Mostrar el splash solo si existe una sesión válida que debe restaurarse.
      const sessionKey = 'portonpro_session_v4';
      const activeSessionKey = 'portonpro_active_auth_session_v1';
      let savedSession = null;
      try {
        savedSession = sessionStorage.getItem(sessionKey);
      } catch (error) {}
      if (savedSession) {
        try {
          const user = JSON.parse(savedSession);
          const activeId = localStorage.getItem(activeSessionKey);
          if (activeId && activeId !== String(user?.authSessionId || '')) savedSession = null;
        } catch (error) { savedSession = null; }
      }
      if (!savedSession) {
        root.classList.remove('auth-session-pending');
        // Clear pre-tab-scoped state so an old administrator identity cannot
        // be restored into a worker tab after the session upgrade.
        try { localStorage.removeItem(sessionKey); } catch (error) {}
      } else {
        root.classList.add('auth-session-pending');
        window.setTimeout(() => {
          if (!root.classList.contains('auth-session-pending')) return;
          root.classList.remove('auth-session-pending');
          document.getElementById('view-login')?.classList.remove('hidden');
          document.getElementById('view-dashboard')?.classList.add('hidden');
        }, 18000);
      }
    })();
  
