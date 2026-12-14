using Test
include("../src/MediaPolicy.jl")
using .MediaPolicy

@testset "Opexnal media policy" begin
    @test valid_media("image/png", 1024)
    @test !valid_media("application/x-exe", 1024)
    @test !valid_media("video/mp4", 1024)
    @test valid_media("video/mp4", 1024, 30)
end
