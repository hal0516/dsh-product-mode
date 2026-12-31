// Generated from the dashboard source modules by build.mjs.
window.__ModuleLoader__.load({
  id: '@local/product-dashboard',
  factory(require) {
    const React = require('react');
    const modelScopes = new WeakMap();
    const sessionScopes = new WeakMap();
    /*OVERVIEW*/
    return {
      inject: ['slots', 'locale', 'remote', 'remote:workspaceFiles'],
      apply(ctx) {
        ctx.inject(['remote','remote:session'], scope => {
          sessionScopes.set(ctx,scope);
          return ()=>{if(sessionScopes.get(ctx)===scope)sessionScopes.delete(ctx)};
        });
        // Optional: environments without these namespaces still get the rest of the board.
        ctx.inject(['remote','remote:settings','remote:models'], scope => {
          modelScopes.set(ctx,scope);
          return ()=>{if(modelScopes.get(ctx)===scope)modelScopes.delete(ctx)};
        });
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
