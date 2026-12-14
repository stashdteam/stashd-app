import { Redirect } from 'expo-router';

// The share menu only exists in the phone app; on the web preview this route just goes home.
export default function IncomingShareWeb() {
  return <Redirect href="/" />;
}
