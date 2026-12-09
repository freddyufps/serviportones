
    (() => {
      // Aplicar el tema guardado antes de que el CSS pinte la pantalla de carga.
      try {
        const theme = localStorage.getItem('serviportones_visual_theme');
        if (['classic', 'christmas', 'easter', 'holy-week', 'halloween'].includes(theme)) {
          document.documentElement.dataset.seasonalTheme = theme;
        }
      } catch (error) {}
      // Mantener la pantalla de carga hasta decidir si se restaura la sesión
      // o se muestra el acceso.
      const root = document.documentElement;
      root.classList.add('auth-session-pending');
      window.setTimeout(() => {
        if (!root.classList.contains('auth-session-pending')) return;
        root.classList.remove('auth-session-pending');
        document.getElementById('view-login')?.classList.remove('hidden');
        document.getElementById('view-dashboard')?.classList.add('hidden');
      }, 18000);

      // La restauración de sesión conserva la misma pantalla de carga.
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
        // Clear pre-tab-scoped state so an old administrator identity cannot
        // be restored into a worker tab after the session upgrade.
        try { localStorage.removeItem(sessionKey); } catch (error) {}
      }
    })();
  
