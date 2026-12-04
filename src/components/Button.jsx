export default function Button({ variant = 'primary', size = 'md', className = '', type = 'button', children, ...rest }) {
  const sizeClass = size === 'md' ? '' : `btn--${size}`;
  return (
    <button type={type} className={`btn btn--${variant} ${sizeClass} ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}
