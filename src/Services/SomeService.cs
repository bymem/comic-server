using System;

namespace BaseProject.Services;

public class SomeService : ContextService
{

    public int GenerateRandomNumber(int min, int max)
    {
        if (min >= max)
        {
            throw new ArgumentException("Min must be less than Max");
        }
        
        Random random = new Random();
        return random.Next(min, max);
    }
    
}