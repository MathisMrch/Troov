import { useEffect, useRef, useState } from 'react';
import { getCategories } from '../api/categories';
import { updateMe } from '../api/users';
import { FormError } from './AuthCard';

const BIO_MAX = 500;
const USERNAME_RE = /^[a-z0-9_]{3,20}$/; // même règle qu'à l'inscription
const TEXT_FIELDS = ['firstName', 'lastName', 'username', 'city', 'bio'];

const formFrom = (profile) => ({
  firstName: profile.firstName ?? '',
  lastName: profile.lastName ?? '',
  username: profile.username ?? '',
  city: profile.city ?? '',
  bio: profile.bio ?? '',
  interests: profile.interests ?? [],
});

// Ne garde que les champs réellement modifiés (PATCH partiel)
function changedFields(form, profile) {
  const initial = formFrom(profile);
  const changes = {};
  for (const key of TEXT_FIELDS) {
    const value = form[key].trim();
    if (value !== initial[key].trim()) changes[key] = value;
  }
  const sameInterests =
    form.interests.length === initial.interests.length &&
    form.interests.every((interest) => initial.interests.includes(interest));
  if (!sameInterests) changes.interests = form.interests;
  return changes;
}

// Fenêtre modale (élément <dialog> natif : focus piégé, fermeture avec Échap).
// profile : profil affiché ; onSaved(updatedUser) est appelé après l'enregistrement.
export default function EditProfileModal({ profile, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const [form, setForm] = useState(() => formFrom(profile));
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  // Catégories lues dans MongoDB (GET /categories)
  useEffect(() => {
    getCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const requestClose = () => {
    if (!submitting) onClose();
  };

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const toggleInterest = (name) =>
    setForm({
      ...form,
      interests: form.interests.includes(name)
        ? form.interests.filter((c) => c !== name)
        : [...form.interests, name],
    });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const changes = changedFields(form, profile);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    if (changes.username !== undefined && !USERNAME_RE.test(changes.username)) {
      setError('Le nom d’utilisateur doit contenir 3 à 20 caractères (minuscules, chiffres, _).');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      onSaved(await updateMe(changes));
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="edit-profile-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => e.target === e.currentTarget && requestClose()}
      className="m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/50"
    >
      <form onSubmit={handleSubmit} className="space-y-5 p-6">
        <h2 id="edit-profile-title" className="text-xl font-bold text-slate-900">
          Modifier le profil
        </h2>

        <FormError message={error} />

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-firstName" className="label">Prénom</label>
            <input id="edit-firstName" name="firstName" value={form.firstName} onChange={handleChange} maxLength={100} className="input" autoComplete="given-name" />
          </div>
          <div>
            <label htmlFor="edit-lastName" className="label">Nom</label>
            <input id="edit-lastName" name="lastName" value={form.lastName} onChange={handleChange} maxLength={100} className="input" autoComplete="family-name" />
          </div>
        </div>

        <div>
          <label htmlFor="edit-username" className="label">Nom d’utilisateur</label>
          <input id="edit-username" name="username" required value={form.username} onChange={handleChange} className="input" autoComplete="username" />
        </div>

        <div>
          <label htmlFor="edit-city" className="label">Ville</label>
          <input id="edit-city" name="city" value={form.city} onChange={handleChange} maxLength={100} className="input" autoComplete="address-level2" />
        </div>

        <div>
          <label htmlFor="edit-bio" className="label">Présentation</label>
          <textarea id="edit-bio" name="bio" rows={4} maxLength={BIO_MAX} value={form.bio} onChange={handleChange} className="input resize-y" />
          <p className="mt-1 text-right text-xs text-slate-400">{form.bio.length}/{BIO_MAX}</p>
        </div>

        {/* Centres d'intérêt -> users.preferences (MongoDB) et user:{id}:interest:category (Redis) */}
        <fieldset>
          <legend className="label">Centres d’intérêt</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map(({ name }) => {
              const selected = form.interests.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => toggleInterest(name)}
                  aria-pressed={selected}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                    selected
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={requestClose} disabled={submitting} className="btn-secondary">
            Annuler
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
