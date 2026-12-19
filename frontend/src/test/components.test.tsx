import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PropertyCard } from '../components/PropertyCard';
import { StatusBadge } from '../components/ui';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { AuthProvider } from '../context/AuthContext';
import type { Property } from '../lib/types';

const property: Property = {
  id: '1', slug: 'sea-view-3-bhk-abc123', title: 'Sea-view 3 BHK', description: 'Lovely home by the sea in Mumbai.', type: 'apartment', price: 68500000, areaSqft: 1650,
  pricePerSqft: 41515, bedrooms: 3, bathrooms: 3, furnishing: 'semi-furnished', amenities: ['lift'],
  location: { address: '', locality: 'Bandra West', city: 'Mumbai', state: 'Maharashtra', pincode: '400050' },
  images: [{ id: 'i1', url: 'https://images.unsplash.com/photo-1?w=1600' }], status: 'available', version: 0, ownerId: 'u1', createdAt: '2026-12-01', updatedAt: '2026-12-01',
};

function withProviders(ui: React.ReactNode, path = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: ui },
      { path: '/dashboard', element: ui },
      { path: '/login', element: <p>Login page</p> },
    ],
    { initialEntries: [path] },
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe('PropertyCard', () => {
  it('shows price in crore, BHK, area and links to the slug', () => {
    withProviders(<PropertyCard property={property} />);
    expect(screen.getByText('₹6.85 Cr')).toBeInTheDocument();
    expect(screen.getByText('3 BHK')).toBeInTheDocument();
    expect(screen.getByText('1,650 sq ft')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/properties/sea-view-3-bhk-abc123');
  });
});

describe('StatusBadge', () => {
  it('renders the status label', () => {
    render(<StatusBadge status="confirmed" />);
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
  });
});

describe('ProtectedRoute', () => {
  it('sends logged-out visitors to the login page', async () => {
    localStorage.clear();
    withProviders(<ProtectedRoute><p>Secret dashboard</p></ProtectedRoute>, '/dashboard');
    expect(await screen.findByText('Login page')).toBeInTheDocument();
    expect(screen.queryByText('Secret dashboard')).not.toBeInTheDocument();
  });
});
