import { MetaChannelPage } from "../meta-channel";

export default function Page({ searchParams }: PageProps<"/connections/facebook">) {
  return <MetaChannelPage channel="facebook" searchParams={searchParams} />;
}