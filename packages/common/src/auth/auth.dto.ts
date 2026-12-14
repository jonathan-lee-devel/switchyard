/** Body of `POST /api/auth/sign-in`. */
export interface SignInDto {
  email: string;
  password: string;
}

/** A person who can sign in to the admin portal: `GET /api/auth/me` and the answer to a sign-in. */
export interface UserDto {
  id: string;
  email: string;
}
