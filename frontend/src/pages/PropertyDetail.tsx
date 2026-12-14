import { Link, useParams } from 'react-router';
import { motion } from 'motion/react';
import { Bath, BedDouble, Building2, Check, ChevronRight, IndianRupee, MapPin, Pencil, Ruler, Sofa } from 'lucide-react';
import { Seo } from '../components/Seo';
import { Gallery } from '../components/Gallery';
import { BookingForm } from '../components/BookingForm';
import { PropertyCard } from '../components/PropertyCard';
import { EmptyState, ErrorState, PageLoader } from '../components/ui';
import { useProperty, useSimilar } from '../lib/queries';
import { useAuth } from '../context/AuthContext';
import { errorMessage, imageUrl, SITE_URL } from '../lib/api';
import { amenityLabel, bhkLabel, formatArea, formatINR, formatPriceShort, FURNISHING_LABELS, TYPE_LABELS, timeAgo } from '../lib/format';
import axios from 'axios';

export default function PropertyDetail() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { data: p, isLoading, isError, error, refetch } = useProperty(slug);
  const similar = useSimilar(p?.slug);

  if (isLoading) return <PageLoader />;
  if (isError || !p) {
    const missing = axios.isAxiosError(error) && error.response?.status === 404;
    return (
      <div className="container-page py-16">
        {missing ? (
          <EmptyState title="This property is no longer listed" action={<Link to="/properties" className="btn-primary">Browse properties</Link>}>
            It may have been sold or removed by the owner.
          </EmptyState>
        ) : (
          <ErrorState message={errorMessage(error)} onRetry={() => refetch()} />
        )}
      </div>
    );
  }

  const facts = [
    { icon: IndianRupee, label: 'Price', value: formatINR(p.price) },
    ...(p.bedrooms ? [{ icon: BedDouble, label: 'Bedrooms', value: `${p.bedrooms} BHK` }] : []),
    ...(p.bathrooms ? [{ icon: Bath, label: 'Bathrooms', value: String(p.bathrooms) }] : []),
    { icon: Ruler, label: p.type === 'plot' ? 'Plot area' : 'Built-up area', value: formatArea(p.areaSqft) },
    { icon: Building2, label: 'Type', value: TYPE_LABELS[p.type] },
    ...(p.type !== 'plot' ? [{ icon: Sofa, label: 'Furnishing', value: FURNISHING_LABELS[p.furnishing] }] : []),
  ];
  const isOwner = user && p.ownerId === user.id;
  const place = `${p.location.locality}, ${p.location.city}`;

  return (
    <article className="container-page py-8">
      <Seo
        title={`${p.title} in ${place}`}
        description={`${bhkLabel(p.bedrooms, p.type)} for sale in ${place} at ${formatPriceShort(p.price)}. ${formatArea(p.areaSqft)}. ${p.description.slice(0, 120)}`}
        image={p.images[0] ? imageUrl(p.images[0].url, 1200) : undefined}
        path={`/properties/${p.slug}`}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'RealEstateListing',
          name: p.title,
          url: `${SITE_URL}/properties/${p.slug}`,
          datePosted: p.createdAt,
          image: p.images.map((i) => imageUrl(i.url, 1200)),
          offers: { '@type': 'Offer', price: p.price, priceCurrency: 'INR', availability: p.status === 'available' ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut' },
          address: { '@type': 'PostalAddress', addressLocality: p.location.locality, addressRegion: p.location.state, postalCode: p.location.pincode, addressCountry: 'IN' },
          floorSize: { '@type': 'QuantitativeValue', value: p.areaSqft, unitCode: 'FTK' },
        }}
      />

      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1 text-sm text-slate-500">
        <Link to="/properties" className="hover:text-emerald-700">Properties</Link>
        <ChevronRight className="size-3.5" />
        <Link to={`/properties?city=${encodeURIComponent(p.location.city)}`} className="hover:text-emerald-700">{p.location.city}</Link>
        <ChevronRight className="size-3.5" />
        <span className="line-clamp-1 text-slate-700">{p.title}</span>
      </nav>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <Gallery images={p.images} title={p.title} />
      </motion.div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_24rem]">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="chip bg-emerald-50 text-emerald-800">{TYPE_LABELS[p.type]}</span>
                {p.status === 'sold' && <span className="chip bg-rose-100 text-rose-700">Sold</span>}
                <span className="text-xs text-slate-500">Listed {timeAgo(p.createdAt)}</span>
              </div>
              <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{p.title}</h1>
              <p className="mt-2 flex items-center gap-1.5 text-slate-600">
                <MapPin className="size-4 text-emerald-700" />
                {p.location.address ? `${p.location.address}, ` : ''}
                {place}, {p.location.state} {p.location.pincode}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-3xl font-extrabold text-emerald-800">{formatPriceShort(p.price)}</p>
              {p.pricePerSqft && <p className="text-sm text-slate-500">₹{p.pricePerSqft.toLocaleString('en-IN')} per sq ft</p>}
              {isOwner && (
                <Link to={`/properties/${p.id}/edit`} className="btn-secondary mt-3">
                  <Pencil className="size-4" /> Edit listing
                </Link>
              )}
            </div>
          </div>

          <dl className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {facts.map((f, i) => (
              <motion.div key={f.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="card flex items-center gap-3 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <f.icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">{f.label}</dt>
                  <dd className="truncate font-semibold text-slate-900">{f.value}</dd>
                </div>
              </motion.div>
            ))}
          </dl>

          <section className="mt-10">
            <h2 className="text-xl font-bold">About this property</h2>
            <div className="mt-3 space-y-3 leading-relaxed whitespace-pre-line text-slate-700">{p.description}</div>
          </section>

          {p.amenities.length > 0 && (
            <section className="mt-10">
              <h2 className="text-xl font-bold">Amenities</h2>
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.amenities.map((a) => (
                  <li key={a} className="flex items-center gap-2 text-slate-700">
                    <span className="grid size-6 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="size-3.5" /></span>
                    {amenityLabel(a)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.owner && (
            <section className="card mt-10 flex items-center gap-4 p-5">
              <span className="grid size-12 place-items-center rounded-full bg-gradient-to-br from-emerald-600 to-emerald-800 text-lg font-bold text-white">{p.owner.name.charAt(0)}</span>
              <div>
                <p className="font-semibold">Listed by {p.owner.name}</p>
                <p className="text-sm text-slate-500">Owner on NestQuest since {new Date(p.owner.memberSince).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
              </div>
            </section>
          )}
        </div>

        <aside>
          <div className="sticky top-24">
            <BookingForm property={p} />
          </div>
        </aside>
      </div>

      {similar.data && similar.data.length > 0 && (
        <section className="mt-20">
          <h2 className="text-2xl font-bold">Similar properties</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similar.data.map((s, i) => <PropertyCard key={s.id} property={s} index={i} />)}
          </div>
        </section>
      )}
    </article>
  );
}
