// Choose people by searching their name or email (MUI Autocomplete with chips).
// Used to create a group and to add members to a group.
import { useEffect, useState } from 'react';
import Autocomplete from '@mui/material/Autocomplete';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import { UserAvatar } from '@/components/common/Avatar';
import { useDebounce } from '@/hooks/useDebounce';
import { userService } from '@/services';

export function PeoplePicker({ value, onChange, excludeIds = [], label = 'Add people', error, autoFocus }) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const query = useDebounce(input, 250);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    userService
      .search(query)
      .then((users) => !cancelled && setOptions(users.filter((u) => !excludeIds.includes(u._id))))
      .catch(() => !cancelled && setOptions([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Autocomplete
      multiple
      // Keep the dropdown inside the dialog/drawer. A modal dialog blocks clicks outside itself,
      // so a dropdown rendered at the end of <body> could be seen but not clicked.
      disablePortal
      value={value}
      onChange={(_e, next) => onChange(next)}
      inputValue={input}
      onInputChange={(_e, next) => setInput(next)}
      options={options}
      loading={loading}
      filterOptions={(x) => x} // the server already filters
      getOptionLabel={(u) => u.name}
      getOptionKey={(u) => u._id} // names can repeat, ids cannot
      isOptionEqualToValue={(a, b) => a._id === b._id}
      noOptionsText={query ? 'Nobody found with that name or email' : 'Type a name or email'}
      renderOption={(props, u) => {
        const { key: _key, ...rest } = props; // eslint-disable-line no-unused-vars
        return (
          <li key={u._id} {...rest} className={`${rest.className} flex items-center gap-3`}>
            <UserAvatar name={u.name} color={u.avatarColor} size="sm" online={u.online} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{u.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{u.email}</span>
            </span>
          </li>
        );
      }}
      renderValue={(selected, getItemProps) =>
        selected.map((u, index) => {
          const { key, ...itemProps } = getItemProps({ index });
          return <Chip key={key} label={u.name} size="small" {...itemProps} />;
        })
      }
      renderInput={(params) => <TextField {...params} label={label} placeholder="Search by name or email" error={Boolean(error)} helperText={error} autoFocus={autoFocus} />}
    />
  );
}
