import React from 'react';

interface NumberInputProps {
  value: number;
  onChange: (newValue: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

const NumberInput: React.FC<NumberInputProps> = ({ value, onChange, min = 1, max = 100, disabled = false }) => {
  
  const handleValueChange = (newValue: number) => {
    const clampedValue = Math.max(min, Math.min(max, newValue));
    onChange(clampedValue);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = parseInt(e.target.value, 10);
    if (!isNaN(rawValue)) {
      handleValueChange(rawValue);
    } else if (e.target.value === '') {
        // Allow clearing the input, maybe default to min
        onChange(min);
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const rawValue = parseInt(e.target.value, 10);
     if (isNaN(rawValue) || rawValue < min) {
      onChange(min);
    }
  };
  
  const increment = () => handleValueChange(value + 1);
  const decrement = () => handleValueChange(value - 1);

  return (
    <div className="flex items-center gap-1">
      <button 
        onClick={decrement}
        disabled={disabled || value <= min}
        className="px-3 py-2 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:cursor-not-allowed rounded-md transition-colors"
        aria-label="Decrement"
      >
        -
      </button>
      <input 
        type="number"
        value={value}
        onChange={handleInputChange}
        onBlur={handleBlur}
        min={min}
        max={max}
        disabled={disabled}
        className="w-20 text-center bg-slate-900 border border-slate-600 rounded-md px-2 py-2 text-slate-200 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
      />
      <button 
        onClick={increment}
        disabled={disabled || value >= max}
        className="px-3 py-2 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:cursor-not-allowed rounded-md transition-colors"
        aria-label="Increment"
      >
        +
      </button>
    </div>
  );
};

export default NumberInput;