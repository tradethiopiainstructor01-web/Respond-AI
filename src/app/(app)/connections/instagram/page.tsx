import { MetaChannelPage } from "../meta-channel";

export default function Page({ searchParams }: PageProps<"/connections/instagram">) {
  return <MetaChannelPage channel="instagram" searchParams={searchParams} />;
}