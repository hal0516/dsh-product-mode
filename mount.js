// Generated from mount.js, board.js, reader.js, workbench.js, selftest.js and overview.js by build.mjs.
window.__ModuleLoader__.load({
  id: '@local/product-dashboard',
  factory(require) {
    const React = require('react');
    /*OVERVIEW*/
    return {
      inject: ['slots', 'locale', 'remote', 'remote:workspaceFiles'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('productDashboard', messages));
        const translate = ctx.locale.bind('productDashboard');
        function ProductView({sessionId, useSession, useProjection}) {
          const initial = useSession(state => state.cwd);
          const projected = useProjection('workingDirectory');
          const host = useProjection('workingDirectoryHost');
          const hostId = host?.id;
          const cwd = hostId ? host.cwd : typeof projected === 'string' ? projected : initial;
          React.useSyncExternalStore(fn => ctx.locale.subscribe(fn), () => ctx.locale.getSnapshot());
          if (!cwd) return React.createElement('progress', {'aria-label': translate('title')});
          return React.createElement(Overview, {key: JSON.stringify([sessionId, hostId, cwd]), ctx, sessionId, cwd, hostId});
        }
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view', id: 'product-dashboard', order: 20,
          label: () => translate('title'),
        }, ProductView));
      },
    };
  },
});
