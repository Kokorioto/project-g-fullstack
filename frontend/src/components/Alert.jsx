import React from "react";
export default function Alert({ type = 'info', message }) {
  const baseClasses = 'p-4 mb-4 text-sm rounded border';
  let typeClasses = '';
  switch (type) {
    case 'success':
      typeClasses = 'text-green-800 bg-green-50 border-green-300';
      break;
    case 'error':
      typeClasses = 'text-red-800 bg-red-50 border-red-300';
      break;
    case 'warning':
      typeClasses = 'text-yellow-800 bg-yellow-50 border-yellow-300';
      break;
    default:
      typeClasses = 'text-blue-800 bg-blue-50 border-blue-300';
  }
  return (
    <div className={`${baseClasses} ${typeClasses}`}>
      {message}
    </div>
  );
}
