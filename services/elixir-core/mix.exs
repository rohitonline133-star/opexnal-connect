defmodule OpexnalCore.MixProject do
  use Mix.Project
  def project, do: [app: :opexnal_core, version: "1.0.0", elixir: "~> 1.15", start_permanent: Mix.env() == :prod]
  def application, do: [extra_applications: [:logger]]
end