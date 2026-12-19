import { isRouteErrorResponse, Link, useRouteError } from 'react-router';
import { Logo } from './Logo';

/** Friendly fallback for any render error or failed page load (instead of the router's dev screen). */
export function RouteError() {
  const error = useRouteError();
  const chunk = error instanceof Error && /dynamically imported module|Failed to fetch|Importing a module script failed/i.test(error.message);
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="grid min-h-dvh place-items-center bg-slate-50 px-4 text-center">
      <div className="max-w-md">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-8 text-2xl font-bold">{notFound ? 'Page not found' : chunk ? 'NestQuest was just updated' : 'Something went wrong'}</h1>
        <p className="mt-2 text-slate-600">
          {chunk ? 'Reload the page to get the latest version.' : notFound ? 'This page does not exist.' : 'Sorry about that. Please reload the page, or go back to the home page.'}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
          <Link to="/" className="btn-secondary" reloadDocument>Home</Link>
        </div>
      </div>
    </div>
  );
}
