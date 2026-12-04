import { useId } from 'react';

/** Text input, textarea (as="textarea") or select (as="select" + options=[{value,label}]) with label/hint/error. */
export default function InputField({ label, hint, error, as = 'input', options = [], className = '', ...rest }) {
  const id = useId();
  const common = {
    id,
    className: 'input',
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error || hint ? `${id}-msg` : undefined,
    ...rest
  };
  let control;
  if (as === 'textarea') control = <textarea rows={4} {...common} />;
  else if (as === 'select')
    control = (
      <select {...common}>
        {options.map(o => (
          <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>
        ))}
      </select>
    );
  else control = <input {...common} />;

  return (
    <div className={`field ${className}`.trim()}>
      {label && <label htmlFor={id}>{label}</label>}
      {control}
      {(error || hint) && (
        <span id={`${id}-msg`} className={error ? 'field__error' : 'field__hint'}>{error || hint}</span>
      )}
    </div>
  );
}
